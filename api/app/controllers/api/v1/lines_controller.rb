# frozen_string_literal: true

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
        unless ids.is_a?(Array)
          return render json: { error: 'ids must be an array' }, status: :unprocessable_content
        end

        ActiveRecord::Base.transaction do
          ids.each_with_index do |id, index|
            @stanza.lines.find(id).update!(position: index + 1)
          end
        end
        render json: { message: 'Reordered' }
      end

      def move
        line = find_authorized_line(params[:id])
        target_stanza = @document.stanzas.find(params[:stanza_id])
        target_stanza.with_lock do
          new_position = if params[:after_line_id].present?
                          anchor = target_stanza.lines.find(params[:after_line_id])
                          target_stanza.lines.where('position > ?', anchor.position)
                                       .update_all('position = position + 1')
                          anchor.position + 1
                        else
                          target_stanza.lines.maximum(:position).to_i + 1
                        end
          line.update!(stanza: target_stanza, position: new_position)
        end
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

      def find_authorized_line(id)
        Line.joins(:stanza).where(stanzas: { document_id: @document.id }, id: id).first!
      end
    end
  end
end
