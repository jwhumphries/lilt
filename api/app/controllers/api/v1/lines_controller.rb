module Api
  module V1
    class LinesController < ApplicationController
      before_action :set_document
      before_action :set_stanza, except: :move
      before_action :set_line, only: %i[update destroy]

      def create
        line = @stanza.lines.build(line_params)
        if line.save
          render json: { line: LineBlueprint.render_as_hash(line) }, status: :created
        else
          render json: { errors: line.errors.full_messages }, status: :unprocessable_content
        end
      end

      def update
        if @line.update(line_params)
          render json: { line: LineBlueprint.render_as_hash(@line) }
        else
          render json: { errors: @line.errors.full_messages }, status: :unprocessable_content
        end
      end

      def destroy
        @line.destroy
        render json: { message: 'Line deleted' }
      end

      def reorder
        ids = params[:ids]
        ActiveRecord::Base.transaction do
          ids.each_with_index do |id, index|
            @stanza.lines.find(id).update!(position: index + 1)
          end
        end
        render json: { message: 'Reordered' }
      end

      def move
        line = Line.joins(stanza: :document).find_by!(id: params[:id], documents: { user_id: current_user.id })
        target_stanza = @document.stanzas.find(params[:stanza_id])
        new_position = target_stanza.lines.maximum(:position).to_i + 1
        line.update!(stanza: target_stanza, position: new_position)
        render json: { line: LineBlueprint.render_as_hash(line) }
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      private

      def set_document
        @document = current_user.documents.find(params[:document_id])
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def set_stanza
        @stanza = @document.stanzas.find(params[:stanza_id])
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def set_line
        @line = @stanza.lines.find(params[:id])
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def line_params
        params.permit(:content, :position)
      end
    end
  end
end
