# frozen_string_literal: true

module Api
  module V1
    class DocumentsController < ApplicationController
      before_action :set_document, only: %i[update destroy]

      def index
        documents = current_user.documents
                                .includes(stanzas: :lines, tags: [])
                                .order(updated_at: :desc)
        render json: { documents: DocumentBlueprint.render_as_hash(documents, view: :list) }
      end

      def show
        document = current_user.documents
                               .includes(stanzas: :lines, tags: [])
                               .find(params[:id])
        render json: { document: DocumentBlueprint.render_as_hash(document, view: :full) }
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def create
        document = current_user.documents.build(document_params)
        if document.save
          render json: { document: DocumentBlueprint.render_as_hash(document) }, status: :created
        else
          render json: { errors: document.errors.full_messages }, status: :unprocessable_content
        end
      end

      def update
        if @document.update(document_params)
          render json: { document: DocumentBlueprint.render_as_hash(@document) }
        else
          render json: { errors: @document.errors.full_messages }, status: :unprocessable_content
        end
      end

      def destroy
        @document.destroy
        render json: { message: 'Document deleted' }
      end

      private

      def set_document
        @document = current_user.documents.find(params[:id])
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def document_params
        params.permit(:title, :description, :rhyme_scheme)
      end
    end
  end
end
